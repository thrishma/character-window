import { loadArmFinder } from "./arms";
import { answerWith } from "./worker-side";

answerWith(loadArmFinder());
