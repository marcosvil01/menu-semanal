// Única función que toca la red. No sigue redirecciones: una redirección podría
// pedir un host fuera de la lista permitida, así que se devuelve tal cual y el lector la rechaza.
import { USER_AGENT, type Respuesta } from './lector';

export async function pedirReal(url: string): Promise<Respuesta> {
  const r = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xml,text/plain' },
    redirect: 'manual',
    signal: AbortSignal.timeout(20_000),
  });
  return { status: r.status, texto: await r.text(), urlFinal: url };
}

// Igual que pedirReal pero con el cuerpo en bytes (los sitemaps .gz no son texto).
export async function pedirBytes(url: string): Promise<{ status: number; bytes: Uint8Array }> {
  const r = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/xml,application/gzip,text/xml' },
    redirect: 'manual',
    signal: AbortSignal.timeout(20_000),
  });
  return { status: r.status, bytes: new Uint8Array(await r.arrayBuffer()) };
}
