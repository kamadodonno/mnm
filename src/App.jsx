
import { useState, useEffect } from "react";
import "./App.css";
import Auth from "./Auth";
import { supabase } from "./lib/supabase";

const features = [
  { id: "games", icon: "🎮", title: "Game Room", description: "A little friendly competition.", color: "pink", tag: "PLAY TOGETHER" },
  { id: "booth", icon: "📸", title: "Photobooth", description: "Capture our silly moments.", color: "peach", tag: "MAKE MEMORIES" },
  { id: "memories", icon: "🖼️", title: "Memory Lane", description: "Our favourite moments in one place.", color: "lavender", tag: "LOOK BACK" },
  { id: "chat", icon: "💬", title: "Little Messages", description: "A space for all our conversations.", color: "mint", tag: "STAY CONNECTED" },
  { id: "music", icon: "🎵", title: "Music Room", description: "Songs that remind us of each other.", color: "yellow", tag: "LISTEN TOGETHER" },
  { id: "activities", icon: "✨", title: "Random Fun", description: "Questions, challenges and surprises.", color: "blue", tag: "SOMETHING FUN" },
];

export default function App() {
  const [active, setActive] = useState("home");
  const [session, setSession] = useState(undefined);
  const [profile, setProfile] = useState(null); // 🟢 NEW

  // 🟡 UPDATED: Authentication and session management
  useEffect(() => {
    if (!supabase) {
      setSession(null);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
      }
    );

    return () => data.subscription.unsubscribe();
  }, []);

  // 🟢 NEW: Load logged-in user's profile from Supabase
 
// Load the logged-in user's profile
useEffect(() => {
  async function loadProfile() {
    if (!session?.user?.id || !supabase) {
      setProfile(null);
      return;
    }

    const user = session.user;

    // Fallback information from signup
    const fallbackProfile = {
      username: user.user_metadata?.username || '',
      display_name: user.user_metadata?.display_name || '',
      avatar_url: null,
      bio: '',
      status: 'Hey! I am using MNM.',
    };

    const { data, error } = await supabase
      .from('profiles')
      .select('username, display_name, avatar_url, bio, status')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      console.error('Profile loading error:', error);
    }

    setProfile({
      ...fallbackProfile,
      ...(data || {}),
      display_name:
        data?.display_name ||
        fallbackProfile.display_name ||
        'MNM Friend',
    });
  }

  loadProfile();
}, [session?.user?.id]);


  // 🟡 UPDATED: Loading screen
  if (session === undefined) {
    return <div style={{ padding: 40 }}>Loading MNM...</div>;
  }

  // 🟡 UPDATED: Show authentication when logged out
  if (!session) {
    return <Auth />;
  }

  // Existing logout functionality
  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error);
    }
  }

  const selectedFeature = features.find((item) => item.id === active);

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={() => setActive("home")}>
          <span className="brand-icon">♡</span>
          <span>mnm<span className="brand-dot">.</span></span>
        </a>

        <div className="sidebar-label">YOUR LITTLE SPACE</div>

        <nav className="navigation">
          <button
            className={active === "home" ? "nav-item active" : "nav-item"}
            onClick={() => setActive("home")}
          >
            <span>⌂</span> Home
          </button>

          {features.map((item) => (
            <button
              key={item.id}
              className={active === item.id ? "nav-item active" : "nav-item"}
              onClick={() => setActive(item.id)}
            >
              <span>{item.icon}</span> {item.title}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="tiny-heart">♡</div>
          <p>Different places,<br />same little world.</p>
          <span>MADE WITH LOVE</span>
        </div>
      </aside>

      <section className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            YOUR SPACE <span>/</span>{" "}
            {active === "home" ? "HOME" : active.toUpperCase()}
          </div>

          {/* 🟡 UPDATED: Actual logged-in user information */}
          <div className="profile">
            <span className="online-dot" />

            <span>
              {profile?.display_name || "Our little corner"}
              {profile?.username && ` (@${profile.username})`}
            </span>

            <div className="profile-avatar">
              {profile?.display_name?.charAt(0)?.toUpperCase() || "♡"}
            </div>

            <button className="logout-button" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </header>

        {active === "home" ? (
          <>
            <section className="welcome-section">
              <div className="welcome-copy">
                <span className="eyebrow">A LITTLE PLACE FOR US ✿</span>

                <h1>
                  Distance means so little when{" "}
                  <em>someone means so much.</em>
                </h1>

                <p>
                  Welcome to our little corner of the internet.
                  Let's make some memories, even from miles away.
                </p>

                <button
                  className="primary-button"
                  onClick={() => setActive("games")}
                >
                  Let's hang out <span>↗</span>
                </button>
              </div>

              <div className="welcome-art">
                <div className="sun-circle">☀</div>
                <div className="art-heart">♡</div>
                <div className="art-caption">
                  you + me<br />always connected
                </div>
                <div className="sparkle sparkle-one">✦</div>
                <div className="sparkle sparkle-two">✧</div>
                <div className="art-bottom">A WORLD OF OUR OWN</div>
              </div>
            </section>

            <section className="status-section">
              <div>
                <span className="section-kicker">THE GOOD STUFF</span>
                <h2>What shall we do today?</h2>
              </div>

              <span className="status-note">♡ MADE FOR TWO</span>
            </section>

            <section className="feature-grid">
              {features.map((item) => (
                <button
                  key={item.id}
                  className={`feature-card ${item.color}`}
                  onClick={() => setActive(item.id)}
                >
                  <span className="feature-tag">{item.tag}</span>
                  <span className="feature-icon">{item.icon}</span>
                  <span className="feature-title">{item.title}</span>
                  <span className="feature-description">
                    {item.description}
                  </span>
                  <span className="feature-arrow">↗</span>
                </button>
              ))}
            </section>

            <section className="bottom-note">
              <span>♡</span>
              <p>
                It doesn't matter how far apart we are.
                We always have a place to meet.
              </p>
              <span>♡</span>
            </section>
          </>
        ) : (
          <section className="coming-soon">
            <span className="coming-icon">{selectedFeature?.icon}</span>
            <span className="eyebrow">A LITTLE SOMETHING IS COMING</span>
            <h1>{selectedFeature?.title}</h1>
            <p>{selectedFeature?.description}</p>
            <p className="coming-detail">
              We're building this little corner of MNM. Stay tuned!
            </p>
            <button
              className="primary-button"
              onClick={() => setActive("home")}
            >
              ← Back home
            </button>
          </section>
        )}

        <footer className="footer">
          <span>MNМ © 2026</span>
          <span>MADE FOR FRIENDSHIP, WHEREVER YOU ARE ♡</span>
        </footer>
      </section>
    </main>
  );
}
