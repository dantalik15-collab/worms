import Phaser from 'phaser';
import { HEIGHT, WIDTH } from './core/rules';
import { ArenaScene } from './view/arena-scene';
import './style.css';

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'arena',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#80c7c3',
  banner: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  audio: { noAudio: true },
  input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  scene: ArenaScene,
});
