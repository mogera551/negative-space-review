import { mount, unmount, flushSync } from 'svelte';
import { Tween, Spring } from 'svelte/motion';
import Num from './Num.svelte';
import Sel from './Sel.svelte';
import Reset from './Reset.svelte';
window.S = { mount, unmount, flushSync, Tween, Spring, Num, Sel, Reset };
