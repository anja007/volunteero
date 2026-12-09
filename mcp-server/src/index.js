#!/usr/bin/env node
// Volunteero MCP strežnik (stdio). Kliče obstoječi REST API backenda.
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { preberiNastavitve, ustvariOdjemalca } from './api.js';
import { registrirajOrodja } from './orodja.js';
import { registrirajVire } from './viri.js';

const nastavitve = preberiNastavitve();

function ustvariStreznik() {
  const server = new McpServer({ name: 'volunteero', version: '1.0.0' });
  registrirajOrodja(server, ustvariOdjemalca(nastavitve));
  registrirajVire(server);
  return server;
}

serveStdio(ustvariStreznik);
// stdout je kanal protokola – dnevnik samo na stderr
console.error(`Volunteero MCP strežnik teče (stdio), API: ${nastavitve.url}`);
