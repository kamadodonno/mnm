
import { useState, useEffect, useCallback } from "react";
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
  const [profile, setProfile] = useState(null);

  const [friends, setFriends] = useState([]);
  const [requests, setRequests] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [friendLoading, setFriendLoading] = useState(false);
  const [friendMessage, setFriendMessage] = useState("");
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeConfirmation, setRemoveConfirmation] = useState("");
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange(
      (_event, newSession) => setSession(newSession)
    );

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    async function loadProfile() {
      if (!session?.user?.id || !supabase) {
        setProfile(null);
        return;
      }

      const user = session.user;
      const fallback = {
        username: user.user_metadata?.username || "",
        display_name: user.user_metadata?.display_name || "",
        avatar_url: null,
        bio: "",
        status: "Hey! I am using MNM.",
      };

      const { data, error } = await supabase
        .from("profiles")
        .select("username, display_name, avatar_url, bio, status")
        .eq("id", user.id)
        .maybeSingle();

      if (error) console.error("Profile loading error:", error);

      setProfile({
        ...fallback,
        ...(data || {}),
        display_name: data?.display_name || fallback.display_name || "MNM Friend",
      });
    }

    loadProfile();
  }, [session?.user?.id]);

  const loadFriends = useCallback(async () => {
    if (!supabase || !session?.user?.id) return;

    setFriendLoading(true);
    setFriendMessage("");

    const [friendsResult, requestsResult] = await Promise.all([
      supabase.rpc("mnm_list_friends"),
      supabase.rpc("mnm_list_friend_requests"),
    ]);

    if (friendsResult.error) {
      console.error("Friends loading error:", friendsResult.error);
      setFriendMessage(friendsResult.error.message);
    } else {
      setFriends(friendsResult.data || []);
    }

    if (requestsResult.error) {
      console.error("Requests loading error:", requestsResult.error);
      setFriendMessage(requestsResult.error.message);
    } else {
      setRequests(requestsResult.data || []);
    }

    setFriendLoading(false);
  }, [session?.user?.id]);

  useEffect(() => {
    if (active === "friends" && session?.user?.id) {
      loadFriends();
    }
  }, [active, session?.user?.id, loadFriends]);

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();
    if (error) console.error("Logout error:", error);
  }

  async function searchUsers(e) {
    e.preventDefault();
    setFriendMessage("");
    setSearchResults([]);

    if (searchText.trim().length < 3) {
      setFriendMessage("Enter at least 3 characters to search.");
      return;
    }

    setSearching(true);
    const { data, error } = await supabase.rpc("mnm_search_users", {
      search_text: searchText.trim(),
    });
    setSearching(false);

    if (error) {
      setFriendMessage(error.message);
      return;
    }

    setSearchResults(data || []);
    if (!data?.length) setFriendMessage("No matching users found.");
  }

  async function sendRequest(username) {
    setFriendMessage("");
    const { error } = await supabase.rpc("mnm_send_friend_request", {
      target_username: username,
    });

    if (error) {
      setFriendMessage(error.message);
      return;
    }

    setFriendMessage(`Friend request sent to @${username}!`);
    setSearchResults((current) =>
      current.filter((person) => person.username !== username)
    );
  }

  async function respondToRequest(requestId, accept) {
    setFriendMessage("");

    const { error } = await supabase.rpc("mnm_respond_friend_request", {
      request_id: requestId,
      accept_request: accept,
    });

    if (error) {
      setFriendMessage(error.message);
      return;
    }

    setFriendMessage(accept ? "Friend request accepted! ♡" : "Request declined.");
    await loadFriends();
  }

  async function removeFriend() {
    if (!removeTarget || removing) return;

    if (
      removeConfirmation.trim().toLowerCase() !==
      removeTarget.username.trim().toLowerCase()
    ) {
      return;
    }

    setRemoving(true);
    const { error } = await supabase.rpc("mnm_remove_friend", {
      target_username: removeTarget.username,
    });
    setRemoving(false);

    if (error) {
      setFriendMessage(error.message);
      return;
    }

    setFriends((current) =>
      current.filter((friend) => friend.user_id !== removeTarget.user_id)
    );
    setFriendMessage(`@${removeTarget.username} has been removed from your friends.`);
    setRemoveTarget(null);
    setRemoveConfirmation("");
  }

  if (session === undefined) {
    return <div style={{ padding: 40 }}>Loading MNM...</div>;
  }

  if (!session) return <Auth />;

  const selectedFeature = features.find((item) => item.id === active);

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" onClick={() => setActive("home")}>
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

          <button
            className={active === "friends" ? "nav-item active" : "nav-item"}
            onClick={() => setActive("friends")}
          >
            <span>♡</span> Friends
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
            YOUR SPACE <span>/</span> {active === "home" ? "HOME" : active.toUpperCase()}
          </div>

          <div className="profile">
            <span className="online-dot" />
            <span>
              {profile?.display_name || "MNM Friend"}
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

        {active === "friends" ? (
          <section className="friends-page">
            <div className="friends-heading">
              <span className="eyebrow">YOUR PEOPLE ♡</span>
              <h1>Friends</h1>
              <p>Find your people, one connection at a time.</p>
            </div>

            <section className="friend-panel">
              <h2>Find a friend</h2>
              <p>Search using their MNM username.</p>

              <form className="friend-search" onSubmit={searchUsers}>
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Enter a username..."
                  minLength={3}
                />
                <button type="submit" disabled={searching}>
                  {searching ? "Searching..." : "Search"}
                </button>
              </form>

              {searchResults.map((person) => (
                <div className="friend-row" key={person.user_id}>
                  <div className="friend-avatar">
                    {(person.display_name || person.username || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="friend-info">
                    <strong>{person.display_name || person.username}</strong>
                    <span>@{person.username}</span>
                  </div>
                  <button
                    className="friend-action"
                    onClick={() => sendRequest(person.username)}
                  >
                    Add friend
                  </button>
                </div>
              ))}
            </section>

            <section className="friend-panel">
              <div className="friend-section-heading">
                <div>
                  <h2>Friend requests</h2>
                  <p>People who would like to connect with you.</p>
                </div>
                <span className="friend-count">{requests.length}</span>
              </div>

              {friendLoading && <p className="friend-empty">Loading requests...</p>}

              {!friendLoading && requests.length === 0 && (
                <p className="friend-empty">No pending requests right now.</p>
              )}

              {requests.map((request) => (
                <div className="friend-row" key={request.request_id}>
                  <div className="friend-avatar">
                    {(request.display_name || request.username || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="friend-info">
                    <strong>{request.display_name || request.username}</strong>
                    <span>@{request.username}</span>
                  </div>
                  <div className="friend-actions">
                    <button
                      className="friend-action"
                      onClick={() => respondToRequest(request.request_id, true)}
                    >
                      Accept
                    </button>
                    <button
                      className="friend-secondary"
                      onClick={() => respondToRequest(request.request_id, false)}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </section>

            <section className="friend-panel">
              <div className="friend-section-heading">
                <div>
                  <h2>Your friends</h2>
                  <p>Your MNM connections.</p>
                </div>
                <span className="friend-count">{friends.length}</span>
              </div>

              {friends.length === 0 && (
                <p className="friend-empty">You haven't added any friends yet. Search for someone above!</p>
              )}

              {friends.map((friend) => (
                <div className="friend-row" key={friend.user_id}>
                  <div className="friend-avatar">
                    {(friend.display_name || friend.username || "?").charAt(0).toUpperCase()}
                  </div>
                  <div className="friend-info">
                    <strong>{friend.display_name || friend.username}</strong>
                    <span>@{friend.username}</span>
                    {friend.status && <small>{friend.status}</small>}
                  </div>
                  <button
                    className="friend-remove"
                    onClick={() => {
                      setRemoveTarget(friend);
                      setRemoveConfirmation("");
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </section>

            {friendMessage && (
              <p className="friend-message" role="status">{friendMessage}</p>
            )}

            <button className="friend-refresh" onClick={loadFriends}>
              ↻ Refresh friends and requests
            </button>
          </section>
        ) : active === "home" ? (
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
                <button className="primary-button" onClick={() => setActive("friends")}>
                  Find your friends <span>↗</span>
                </button>
              </div>

              <div className="welcome-art">
                <div className="sun-circle">☀</div>
                <div className="art-heart">♡</div>
                <div className="art-caption">you + me<br />always connected</div>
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
              <span className="status-note">♡ MADE FOR FRIENDSHIP</span>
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
                  <span className="feature-description">{item.description}</span>
                  <span className="feature-arrow">↗</span>
                </button>
              ))}
            </section>

            <section className="bottom-note">
              <span>♡</span>
              <p>It doesn't matter how far apart we are. We always have a place to meet.</p>
              <span>♡</span>
            </section>
          </>
        ) : (
          <section className="coming-soon">
            <span className="coming-icon">{selectedFeature?.icon}</span>
            <span className="eyebrow">A LITTLE SOMETHING IS COMING</span>
            <h1>{selectedFeature?.title}</h1>
            <p>{selectedFeature?.description}</p>
            <p className="coming-detail">We're building this little corner of MNM. Stay tuned!</p>
            <button className="primary-button" onClick={() => setActive("home")}>
              ← Back home
            </button>
          </section>
        )}

        <footer className="footer">
          <span>MNM © 2026</span>
          <span>MADE FOR FRIENDSHIP, WHEREVER YOU ARE ♡</span>
        </footer>
      </section>

      {removeTarget && (
        <div className="friend-modal-backdrop">
          <section
            className="friend-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-friend-title"
          >
            <button
              className="friend-modal-close"
              onClick={() => {
                setRemoveTarget(null);
                setRemoveConfirmation("");
              }}
              aria-label="Close"
            >
              ×
            </button>

            <span className="eyebrow">PLEASE CONFIRM</span>
            <h2 id="remove-friend-title">Remove this friend?</h2>
            <p>
              You're about to remove <strong>{removeTarget.display_name || removeTarget.username}</strong>
              {" "}(@{removeTarget.username}) from your friends.
            </p>
            <p>This will end the friendship connection. It will not delete either account.</p>

            <label htmlFor="confirmFriendUsername">
              Type <strong>@{removeTarget.username}</strong> to confirm.
            </label>
            <input
              id="confirmFriendUsername"
              value={removeConfirmation}
              onChange={(e) => setRemoveConfirmation(e.target.value)}
              placeholder="Enter their username"
              autoComplete="off"
            />

            <div className="friend-modal-actions">
              <button
                className="friend-secondary"
                onClick={() => {
                  setRemoveTarget(null);
                  setRemoveConfirmation("");
                }}
                disabled={removing}
              >
                Cancel
              </button>
              <button
                className="friend-remove"
                onClick={removeFriend}
                disabled={
                  removing ||
                  removeConfirmation.trim().toLowerCase() !==
                    removeTarget.username.trim().toLowerCase()
                }
              >
                {removing ? "Removing..." : "Remove friend"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
