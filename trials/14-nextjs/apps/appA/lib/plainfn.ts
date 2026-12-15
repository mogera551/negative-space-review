'use server'
import { bump } from './store'
export async function serverFnForProxy() { return { n: bump('serverFnForProxy'), pid: process.pid } }
