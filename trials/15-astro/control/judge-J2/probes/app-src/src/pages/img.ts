export async function GET() {
  await new Promise(r => setTimeout(r, 1500));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64');
  return new Response(png, { headers: { 'content-type': 'image/png' } });
}
