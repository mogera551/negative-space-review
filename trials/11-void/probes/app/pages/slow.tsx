import { action } from '@void/react';
import { useEffect } from 'react';
export default function Slow(props: any) { useEffect(() => { (window as any).__action = action; }); return <pre id="props">{JSON.stringify(props)}</pre>; }
