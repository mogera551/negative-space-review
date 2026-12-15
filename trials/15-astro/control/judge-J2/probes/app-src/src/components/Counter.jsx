import { useState } from 'preact/hooks';
export default function Counter({ label }) {
  const [n, setN] = useState(0);
  return <div><span id="label">{label}</span> <button id="inc" onClick={() => setN(n + 1)}>inc</button> <span id="count">{n}</span></div>;
}
