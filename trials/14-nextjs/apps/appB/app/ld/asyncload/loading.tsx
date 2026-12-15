export default async function Loading() { await new Promise((r) => setTimeout(r, 500)); return <p id="loading">ASYNC-LOADING</p> }
