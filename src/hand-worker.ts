import { loadHandFinder } from "./hands";
import { answerWith } from "./worker-side";

answerWith(loadHandFinder());
