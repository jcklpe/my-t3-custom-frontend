use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Request, State},
    http::{HeaderValue, Method, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    env, fs, io,
    net::Ipv4Addr,
    path::{Component, Path, PathBuf},
    process::Stdio,
    sync::Arc,
    time::Duration,
};
use subtle::ConstantTimeEq;
use tokio::{net::TcpListener, process::Command, time::timeout};
use url::Url;

const T3_ORIGIN: &str = "t3code://app";

struct Igor {
    host: String,
    authorization: String,
    chrome: PathBuf,
    chrome_data: PathBuf,
}

#[derive(Deserialize)]
struct LocalState {
    profile: ProfileState,
}

#[derive(Deserialize)]
struct ProfileState {
    info_cache: BTreeMap<String, ProfileInfo>,
}

#[derive(Deserialize)]
struct ProfileInfo {
    name: String,
    #[serde(default)]
    is_omitted: bool,
}

#[derive(Serialize)]
struct Profile {
    id: String,
    name: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct OpenLink {
    profile: String,
    url: String,
}

type ApiError = (StatusCode, &'static str);

fn read_profiles(chrome_data: &Path) -> Result<Vec<Profile>, ApiError> {
    let data = fs::read(chrome_data.join("Local State")).map_err(|_| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            "Igor could not read Chrome profiles.",
        )
    })?;
    let state: LocalState = serde_json::from_slice(&data).map_err(|_| {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            "Igor could not read Chrome profiles.",
        )
    })?;

    let mut profiles: Vec<_> = state
        .profile
        .info_cache
        .into_iter()
        .filter(|(id, info)| {
            let mut components = Path::new(id).components();
            !info.is_omitted
                && matches!(components.next(), Some(Component::Normal(part)) if part == id.as_str())
                && components.next().is_none()
                && chrome_data.join(id).join("Preferences").is_file()
        })
        .map(|(id, info)| Profile {
            id,
            name: info.name,
        })
        .collect();
    profiles.sort_by(|first, second| first.name.cmp(&second.name).then(first.id.cmp(&second.id)));
    Ok(profiles)
}

fn parse_link(raw: &str) -> Result<Url, ApiError> {
    let invalid = (
        StatusCode::BAD_REQUEST,
        "Igor accepts HTTP and HTTPS links.",
    );
    let url = Url::parse(raw).map_err(|_| invalid)?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err(invalid);
    }
    Ok(url)
}

async fn list_profiles(State(igor): State<Arc<Igor>>) -> Result<Json<Vec<Profile>>, ApiError> {
    read_profiles(&igor.chrome_data).map(Json)
}

async fn open_link(
    State(igor): State<Arc<Igor>>,
    Json(link): Json<OpenLink>,
) -> Result<StatusCode, ApiError> {
    let url = parse_link(&link.url)?;
    if !read_profiles(&igor.chrome_data)?
        .iter()
        .any(|profile| profile.id == link.profile)
    {
        return Err((
            StatusCode::BAD_REQUEST,
            "That Chrome profile is unavailable.",
        ));
    }

    let failed = (
        StatusCode::BAD_GATEWAY,
        "Igor could not open Google Chrome.",
    );
    let mut command = Command::new(&igor.chrome);
    command
        .arg(format!("--profile-directory={}", link.profile))
        .arg(url.as_str())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    // Stopping the launch agent must leave any Chrome instance it started alive.
    #[cfg(unix)]
    command.process_group(0);
    let mut child = command.spawn().map_err(|_| failed)?;
    match timeout(Duration::from_millis(350), child.wait()).await {
        Ok(Ok(status)) if status.success() => {}
        Ok(_) => return Err(failed),
        Err(_) => {
            // A cold launch can own the Chrome process for the life of the browser.
            tokio::spawn(async move {
                let _ = child.wait().await;
            });
        }
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn authorize(State(igor): State<Arc<Igor>>, request: Request, next: Next) -> Response {
    let headers = request.headers();
    // T3 strips its Origin from outgoing main-window requests. The bearer token is required either way.
    if headers
        .get(header::HOST)
        .and_then(|value| value.to_str().ok())
        != Some(igor.host.as_str())
        || headers
            .get_all(header::ORIGIN)
            .iter()
            .any(|value| value != T3_ORIGIN)
    {
        return StatusCode::FORBIDDEN.into_response();
    }

    let mut response = if request.method() == Method::OPTIONS {
        let mut response = StatusCode::NO_CONTENT.into_response();
        response.headers_mut().insert(
            header::ACCESS_CONTROL_ALLOW_METHODS,
            HeaderValue::from_static("GET, POST"),
        );
        response.headers_mut().insert(
            header::ACCESS_CONTROL_ALLOW_HEADERS,
            HeaderValue::from_static("Authorization, Content-Type"),
        );
        response
    } else if headers
        .get(header::AUTHORIZATION)
        .is_some_and(|value| bool::from(value.as_bytes().ct_eq(igor.authorization.as_bytes())))
    {
        next.run(request).await
    } else {
        StatusCode::UNAUTHORIZED.into_response()
    };

    response.headers_mut().insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static(T3_ORIGIN),
    );
    response
        .headers_mut()
        .insert(header::VARY, HeaderValue::from_static("Origin"));
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let [token_path, port, chrome, chrome_data]: [String; 4] = env::args()
        .skip(1)
        .collect::<Vec<_>>()
        .try_into()
        .map_err(|_| {
            io::Error::other("Usage: igor TOKEN_FILE PORT CHROME_EXECUTABLE CHROME_DATA")
        })?;
    let token = fs::read_to_string(token_path)?;
    let token = token.trim();
    if token.len() != 64 || !token.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(io::Error::other("Invalid Igor token file.").into());
    }

    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port.parse::<u16>()?)).await?;
    let igor = Arc::new(Igor {
        host: listener.local_addr()?.to_string(),
        authorization: format!("Bearer {token}"),
        chrome: chrome.into(),
        chrome_data: chrome_data.into(),
    });
    let app = Router::new()
        .route("/v1/chrome/profiles", get(list_profiles))
        .route("/v1/chrome/open", post(open_link))
        .layer(DefaultBodyLimit::max(16 * 1024))
        .layer(middleware::from_fn_with_state(igor.clone(), authorize))
        .with_state(igor);
    axum::serve(listener, app).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use tower::ServiceExt;

    #[tokio::test]
    async fn accepts_t3_requests_with_stripped_origin_and_requires_the_token() {
        let igor = Arc::new(Igor {
            host: "127.0.0.1:43167".into(),
            authorization: "Bearer fixture".into(),
            chrome: PathBuf::new(),
            chrome_data: PathBuf::new(),
        });
        let app = Router::new()
            .route("/profiles", get(|| async { StatusCode::OK }))
            .layer(middleware::from_fn_with_state(igor, authorize));

        for (method, origin, token, expected) in [
            ("OPTIONS", None, None, StatusCode::NO_CONTENT),
            ("GET", None, Some("Bearer fixture"), StatusCode::OK),
            (
                "GET",
                Some(T3_ORIGIN),
                Some("Bearer fixture"),
                StatusCode::OK,
            ),
            ("GET", None, None, StatusCode::UNAUTHORIZED),
            (
                "GET",
                None,
                Some("Bearer invalid"),
                StatusCode::UNAUTHORIZED,
            ),
            (
                "GET",
                Some("null"),
                Some("Bearer fixture"),
                StatusCode::FORBIDDEN,
            ),
            (
                "GET",
                Some("https://example.com"),
                Some("Bearer fixture"),
                StatusCode::FORBIDDEN,
            ),
        ] {
            let mut request = Request::builder()
                .method(method)
                .uri("/profiles")
                .header(header::HOST, "127.0.0.1:43167");
            if let Some(origin) = origin {
                request = request.header(header::ORIGIN, origin);
            }
            if let Some(token) = token {
                request = request.header(header::AUTHORIZATION, token);
            }
            let response = app
                .clone()
                .oneshot(request.body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(response.status(), expected, "{method}, {origin:?}");
            if expected != StatusCode::FORBIDDEN {
                assert_eq!(
                    response.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN],
                    T3_ORIGIN
                );
            }
        }
    }

    #[test]
    fn only_accepts_web_links_without_credentials() {
        for url in [
            "file:///tmp/example",
            "https://user@example.com",
            "--new-window",
        ] {
            assert!(parse_link(url).is_err(), "{url}");
        }
        let url = parse_link("https://example.com/?x=a%26b#heading").unwrap();
        assert_eq!(url.as_str(), "https://example.com/?x=a%26b#heading");
    }
}
