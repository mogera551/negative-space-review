<script>
	let a = $state(3);
	let b = $state(4);
	const t = (v) => (v === null ? 'null' : typeof v);
	export function read() { return { a, ta: t(a), b, tb: t(b) }; }
</script>
<input id="a" type="number" bind:value={a} />
<input id="b" type="number" bind:value={b} />
