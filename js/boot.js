// index.html의 인라인 스크립트를 옮긴 파일(2026-12-30): CSP에서 인라인 스크립트를 막기 위해 따로 둔다.
import { mountMessengerTutorial } from './tutorial.js?v=20261122-tip1';
import { initMessengerPet } from './messenger-pet.js?v=20261116-pet1';

initMessengerPet();
mountMessengerTutorial();
