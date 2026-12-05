// Única función que toca la red. No sigue redirecciones: una redirección podría
// pedir un host fuera de la lista permitida, así que se devuelve tal cual y el lector la rechaza.
import { HOSTS_LECTOR, USER_AGENT, type Respuesta } from './lector';

// Última barrera: solo https y los hosts del lector, aunque quien llame se equivoque.
function exigirPermitida(url: string) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !Object.values(HOSTS_LECTOR).includes(u.host)) {
    throw new Error(`Petición rechazada: ${u.host} no está entre los hosts permitidos.`);
  }
}

export async function pedirReal(url: string): Promise<Respuesta> {
  exigirPermitida(url);
  const r = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xml,text/plain' },
    redirect: 'manual',
    signal: AbortSignal.timeout(20_000),
  });
  return { status: r.status, texto: await r.text(), urlFinal: url };
}

// Igual que pedirReal pero con el cuerpo en bytes (los sitemaps .gz no son texto).
export async function pedirBytes(url: string): Promise<{ status: number; bytes: Uint8Array }> {
  exigirPermitida(url);
  const r = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/xml,application/gzip,text/xml' },
    redirect: 'manual',
    signal: AbortSignal.timeout(20_000),
  });
  return { status: r.status, bytes: new Uint8Array(await r.arrayBuffer()) };
}
