/** What every block form gets: its block, its path (`blocks.3`), and a way to change it. */
export type FormProps<B> = {
  block: B;
  path: string;
  onChange: (update: (block: B) => B) => void;
};
