import { Component } from 'react';
import { KEY } from '../lib/store.js';

export function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** A bug must never stand between someone and their history. */
export class Crash extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="crash">
        <h1>Something broke</h1>
        <p>Your history is still saved in this browser. Reload to try again, or save a copy first.</p>
        <div className="row">
          <button className="btn primary" onClick={() => location.reload()}>Reload</button>
          <button className="btn" onClick={() => download('daily-grind-rescue.json', `{"app":"daily-grind","state":${localStorage.getItem(KEY) || '{}'}}`)}>Save a copy</button>
        </div>
        <pre>{String(this.state.error?.message)}</pre>
      </main>
    );
  }
}
