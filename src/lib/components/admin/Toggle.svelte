<script lang="ts">
	let {
		checked = false,
		onchange,
		title = '',
		small = false
	}: {
		checked?: boolean;
		onchange: (value: boolean) => void;
		title?: string;
		small?: boolean;
	} = $props();
</script>

<button
	type="button"
	role="switch"
	aria-checked={checked}
	class="switch"
	class:on={checked}
	class:small
	{title}
	onclick={() => onchange(!checked)}
>
	<span class="knob"></span>
</button>

<style>
	.switch {
		position: relative;
		width: 40px;
		height: 22px;
		border: none;
		padding: 0;
		border-radius: 999px;
		background: var(--panel-line);
		cursor: pointer;
		flex: none;
		transition: background 0.15s;
	}
	.switch.on {
		background: var(--accent);
	}
	.knob {
		position: absolute;
		width: 16px;
		height: 16px;
		left: 3px;
		top: 3px;
		background: var(--color-primary);
		border-radius: 50%;
		transition: transform 0.15s;
	}
	.switch.on .knob {
		transform: translateX(18px);
		background: #000;
	}

	.switch.small {
		width: 30px;
		height: 17px;
	}
	.switch.small .knob {
		width: 12px;
		height: 12px;
		left: 2.5px;
		top: 2.5px;
	}
	.switch.small.on .knob {
		transform: translateX(13px);
	}
</style>
