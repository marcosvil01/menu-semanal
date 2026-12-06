/// <reference lib="webworker" />
import { configurarHighs } from '../../core';
import { atender, type Pedido } from './protocolo';

configurarHighs({ locateFile: () => new URL(import.meta.env.BASE_URL + 'highs.wasm', self.location.origin).href });

self.onmessage = async (e: MessageEvent<Pedido>) => { self.postMessage(await atender(e.data)); };
