interface IgorConnection {
  readonly port: number;
  readonly token: string;
}

interface ChromeProfile {
  readonly id: string;
  readonly name: string;
}

function isConnection(value: unknown): value is IgorConnection {
  if (!value || typeof value !== "object") return false;
  const { port, token } = value as Partial<IgorConnection>;
  return (
    typeof port === "number" &&
    Number.isInteger(port) &&
    port > 0 &&
    port <= 65535 &&
    typeof token === "string" &&
    /^[a-f0-9]{64}$/.test(token)
  );
}

function isChromeProfile(value: unknown): value is ChromeProfile {
  return (
    !!value &&
    typeof value === "object" &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string"
  );
}

function igorUrl(connection: IgorConnection, endpoint: "profiles" | "open") {
  return `http://127.0.0.1:${connection.port}/v1/chrome/${endpoint}`;
}

function authorization(connection: IgorConnection) {
  return `Bearer ${connection.token}`;
}

export async function getIgorChromeProfiles() {
  if (window.location.origin !== "t3code://app") return null;
  try {
    const signal = AbortSignal.timeout(600);
    const config = await fetch("/igor-connection.json", { cache: "no-store", signal });
    if (!config.ok) return null;
    const connection: unknown = await config.json();
    if (!isConnection(connection)) return null;

    const response = await fetch(igorUrl(connection, "profiles"), {
      headers: { Authorization: authorization(connection) },
      redirect: "error",
      signal,
    });
    if (!response.ok) return null;
    const result: unknown = await response.json();
    if (!Array.isArray(result)) return null;
    return { connection, profiles: result.filter(isChromeProfile) };
  } catch {
    return null;
  }
}

export async function openInIgorChromeProfile(
  connection: IgorConnection,
  profile: string,
  url: string,
) {
  const response = await fetch(igorUrl(connection, "open"), {
    method: "POST",
    headers: {
      Authorization: authorization(connection),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ profile, url }),
    redirect: "error",
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) throw new Error("Igor could not open the link in the selected Chrome profile.");
}
