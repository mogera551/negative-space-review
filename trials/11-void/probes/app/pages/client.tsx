import { action, Form, useForm } from '@void/react';
import { connectEventStream } from 'void/sse/client';
import { useEffect } from 'react';
export default function ClientProbe() {
  const form = useForm('/slow' as any, { name: '' } as any, { throwOnError: false } as any) as any;
  useEffect(() => { (window as any).__action = action; (window as any).__connect = connectEventStream; (window as any).__form = form; });
  return <div><p id="ready">ready</p><Form form={form}><input name="name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} /><button id="submit">go</button></Form><output id="pending">{String(form.pending)}</output><output id="err">{form.error ? String(form.error.status) : ''}</output></div>;
}
