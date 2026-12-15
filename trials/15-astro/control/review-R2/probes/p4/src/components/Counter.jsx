import { useState } from 'preact/hooks';
export default function Counter({ label }) {
  const [n, setN] = useState(0);
  return <div><span class="label">{label}</span> <span class="n">{n}</span> <button class="inc" onClick={() => setN(n + 1)}>+</button></div>;
}
