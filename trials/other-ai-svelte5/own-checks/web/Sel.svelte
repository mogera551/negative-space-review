<script>
	let n = $state(null);
	let u = $state();
	let m = $state(null);
	export function read() { return { n, u, m }; }
</script>
<form id="fs">
	<select id="sn" name="sn" bind:value={n} defaultValue="b"><option>a</option><option>b</option><option>c</option></select>
	<select id="su" name="su" bind:value={u} defaultValue="b"><option>a</option><option>b</option><option>c</option></select>
	<select id="sm" name="sm" bind:value={m}><option>a</option><option selected>b</option><option>c</option></select>
</form>
