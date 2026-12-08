
import { useState } from 'react'
import { supabase } from './lib/supabase'
import './Auth.css'

export default function Auth() {
  const [mode, setMode] = useState('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setMessage('')

    if (!supabase) {
      setMessage('Supabase is not configured. Please check your environment variables.')
      return
    }

    setLoading(true)

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: 'https://kamadodonno.github.io/mnm/',
            data: {
              username: username.trim().toLowerCase(),
              display_name: displayName.trim(),
            },
          },
        })

        if (error) throw error

        if (data.session) {
          setMessage('Account created! You are now signed in.')
        } else {
          setMessage('Account created! Please check your email to confirm your account.')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })

        if (error) throw error
        setMessage('Login successful!')
      }
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <a className="auth-brand" href="/mnm/">♡ mnm<span>.</span></a>

        <span className="auth-eyebrow">YOUR LITTLE WORLD, TOGETHER</span>
        <h1>{mode === 'signup' ? 'A space for us.' : 'Welcome back.'}</h1>
        <p className="auth-description">
          {mode === 'signup'
            ? 'Create your account and start making memories together.'
            : 'Come back to your little corner of the internet.'}
        </p>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'signup' ? 'selected' : ''}
            onClick={() => { setMode('signup'); setMessage('') }}
          >
            Sign up
          </button>
          <button
            type="button"
            className={mode === 'login' ? 'selected' : ''}
            onClick={() => { setMode('login'); setMessage('') }}
          >
            Log in
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <>
              <label htmlFor="displayName">Your name</label>
              <input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Alex"
                required
              />

              <label htmlFor="username">Username</label>
              <input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. alex123"
                pattern="[A-Za-z0-9_]{3,20}"
                title="Use 3–20 letters, numbers or underscores."
                required
              />
            </>
          )}

          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            minLength={8}
            required
          />

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? 'Please wait...' : mode === 'signup' ? 'Create account ♡' : 'Log in ♡'}
          </button>
        </form>

        {message && <p className="auth-message" role="status">{message}</p>}

        <p className="auth-footer">A little place for the people who matter. ♡</p>
      </section>
    </main>
  )
}
git