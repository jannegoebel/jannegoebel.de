import { Component, type ReactNode } from "react";

type Props = { content: unknown; fallback: ReactNode; children: ReactNode };
type State = { content: unknown; failed: boolean };

/** Keeps a draft the preview cannot show from taking the editor with it; tries each new one. */
export class PreviewBoundary extends Component<Props, State> {
  override state: State = { content: this.props.content, failed: false };

  static getDerivedStateFromProps({ content }: Props, state: State): State | null {
    return content === state.content ? null : { content, failed: false };
  }

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
