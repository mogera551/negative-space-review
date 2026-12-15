export const GET = ({ url }) => new Response(null, { status: 302, headers: { location: url.searchParams.get('to') ?? '/b' } });
