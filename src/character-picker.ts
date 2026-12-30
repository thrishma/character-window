import { CHARACTERS, PICTURE_ONLY_LOOK } from "./characters";
import type { ChosenLook } from "./types";

const OWN = "own";

/** The menu of characters, the description under it, and the button for the person's own picture. */
export class CharacterPicker {
  private own: File | null = null;

  constructor(
    private readonly menu: HTMLSelectElement,
    private readonly look: HTMLTextAreaElement,
    file: HTMLInputElement,
  ) {
    for (const { id, name } of CHARACTERS) menu.add(new Option(name, id));
    this.show();
    menu.addEventListener("change", () => this.show());
    file.addEventListener("change", () => {
      const picked = file.files?.[0];
      if (!picked) return;
      this.own = picked;
      const option = [...menu.options].find(({ value }) => value === OWN) ?? new Option("", OWN);
      option.text = `My picture: ${picked.name}`;
      menu.add(option);
      menu.value = OWN;
      this.show();
    });
  }

  private get preset() {
    return CHARACTERS.find(({ id }) => id === this.menu.value);
  }

  private show(): void {
    this.look.value = this.preset?.look ?? PICTURE_ONLY_LOOK;
  }

  get chosen(): ChosenLook {
    const { preset } = this;
    return {
      look: this.look.value.trim() || (preset?.look ?? PICTURE_ONLY_LOOK),
      picture: preset ? preset.picture : this.own,
    };
  }
}
