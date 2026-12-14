export default function App() {
  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Wisp home"><span className="brand-mark">✳</span> wisp</a>
        <span className="status"><span /> YOUR NEXT POSSIBILITY</span>
      </header>

      <section className="welcome" aria-labelledby="welcome-title">
        <div className="orb" aria-hidden="true"><span>✳</span></div>
        <p className="eyebrow">A LITTLE SPACE TO IMAGINE</p>
        <h1 id="welcome-title">What have you been<br /><em>thinking about?</em></h1>
        <p className="intro">A passing idea, a big what-if, something you want to make real.<br />Start anywhere. We’ll figure out the next move together.</p>
        <form className="composer" onSubmit={(event) => event.preventDefault()}>
          <label className="sr-only" htmlFor="idea">Share an idea or intention</label>
          <input id="idea" placeholder="I’ve been thinking about…" />
          <button type="submit" aria-label="Send idea">↗</button>
        </form>
        <div className="prompts" aria-label="Example starting points">
          <span>Or try</span><button type="button">Plan a weekend escape</button><button type="button">Learn something new</button>
        </div>
      </section>

      <footer><span>IMAGINE IT. WANT IT. MAKE IT HAPPEN.</span><span>YOUR IDEAS, IN MOTION.</span></footer>
    </main>
  );
}
