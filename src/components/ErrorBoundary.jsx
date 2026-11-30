import React from "react";

/** Keeps one broken screen from blanking the whole app. */
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("Screen crashed", error, info);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="max-w-lg mx-auto p-6 mt-10 card text-center">
        <h3 className="mb-2">Something went wrong on this screen</h3>
        <p className="text-gray-dark text-sm mb-4">Your data is safe. Try reloading — if it keeps happening, let us know.</p>
        <button className="btn" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
