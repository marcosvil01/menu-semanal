/// <reference lib="webworker" />
import urlWasm from 'highs/runtime?url';
import { configurarHighs } from '../../core';
import { atender, type Pedido } from './protocolo';

configurarHighs({ locateFile: () => urlWasm });

self.onmessage = async (e: MessageEvent<Pedido>) => { self.postMessage(await atender(e.data)); };
