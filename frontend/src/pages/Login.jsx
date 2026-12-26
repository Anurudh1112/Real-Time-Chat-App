
import { useState, useEffect } from "react";
import {
  Link,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  MessageCircle,
  LockKeyhole,
  Mail,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const successMessage = location.state?.message;

  useEffect(() => {
    setEmail("");
    setPassword("");
  }, []);

  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(email, password);

      setEmail("");
      setPassword("");

      navigate("/", { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to login. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-layout">
      <section className="auth-brand-panel">
        <div className="brand-lockup">
          <span className="brand-icon">
            <MessageCircle size={23} />
          </span>
          <span>
            Chatter<span className="brand-dot">.</span>
          </span>
        </div>

        <div className="brand-message">
          <span className="eyebrow">YOUR SPACE TO CONNECT</span>
          <h1>Good conversations start here.</h1>
          <p>
            A simpler, more personal way to stay close to the people who matter.
          </p>

          <div className="brand-decoration">
            <div className="decor-bubble bubble-one">
              Hey! How are you? <span>10:42</span>
            </div>
            <div className="decor-bubble bubble-two">
              Doing great! 😊 <span>10:43</span>
            </div>
          </div>
        </div>

        <p className="brand-footer">
          A little closer, every conversation.
        </p>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-wrap">
          <div className="mobile-brand brand-lockup">
            <span className="brand-icon">
              <MessageCircle size={23} />
            </span>
            <span>
              Chatter<span className="brand-dot">.</span>
            </span>
          </div>

          <span className="eyebrow">WELCOME BACK</span>
          <h2>Sign in to your account</h2>
          <p className="auth-subtitle">
            Pick up where your conversations left off.
          </p>

          {successMessage && (
            <div
              style={{
                marginBottom: "18px",
                padding: "12px 14px",
                borderRadius: "10px",
                background: "#e8f7ee",
                color: "#187442",
                fontSize: "14px",
              }}
              role="status"
            >
              {successMessage}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="auth-form"
            autoComplete="off"
          >
            <label>Email address</label>
            <div className="input-wrap">
              <Mail size={18} />
              <input
                type="email"
                name="login-email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
                required
              />
            </div>

            <label>Password</label>
            <div className="input-wrap">
              <LockKeyhole size={18} />
              <input
                type="password"
                name="login-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>

            {error && <div className="form-error">{error}</div>}

            <button className="primary-button" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          <p className="auth-switch">
            Don't have an account? <Link to="/register">Create one</Link>
          </p>

          <p className="auth-legal">
            Secure authentication powered by JWT.
          </p>
        </div>
      </section>
    </main>
  );
}
