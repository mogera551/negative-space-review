<script>
	let r = $state(5);
	let group = $state(['B']);
	let radio = $state('B');
	let text = $state('start');
	export function read() { return { r, group: [...group], radio, text }; }
</script>
<form id="fr">
	<input id="range" name="range" type="range" min="0" max="10" bind:value={r} defaultValue="20" />
	<input id="ca" type="checkbox" name="cg" value="A" bind:group={group} defaultChecked />
	<input id="cb" type="checkbox" name="cg" value="B" bind:group={group} />
	<input id="ra" type="radio" name="rg" value="A" bind:group={radio} defaultChecked />
	<input id="rb" type="radio" name="rg" value="B" bind:group={radio} />
	<input id="text" name="text" bind:value={text} defaultValue="base" />
	<input id="reset" type="reset" value="Reset" />
</form>
