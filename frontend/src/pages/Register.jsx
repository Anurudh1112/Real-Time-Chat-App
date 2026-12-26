
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  MessageCircle,
  UserRound,
  Mail,
  LockKeyhole,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register, user } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await register(name, email, password);

      // Registration is complete. User must log in separately.
      navigate("/login", {
        replace: true,
        state: {
          message: "Account created successfully! Please sign in.",
        },
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to create account. Please try again."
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
          <span className="eyebrow">MAKE ROOM FOR CONNECTION</span>
          <h1>Your people. Your conversations. One place.</h1>
          <p>Create your account and make every conversation count.</p>

          <div className="brand-decoration">
            <div className="decor-bubble bubble-one">
              Welcome aboard! ✨ <span>Now</span>
            </div>
            <div className="decor-bubble bubble-two">
              Let's catch up! <span>Now</span>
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

          <span className="eyebrow">GET STARTED</span>
          <h2>Create your account</h2>
          <p className="auth-subtitle">
            Join Chatter and start connecting.
          </p>

          <form onSubmit={handleSubmit} className="auth-form">
            <label>Full name</label>
            <div className="input-wrap">
              <UserRound size={18} />
              <input
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={50}
                required
              />
            </div>

            <label>Email address</label>
            <div className="input-wrap">
              <Mail size={18} />
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <label>Password</label>
            <div className="input-wrap">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>

            {error && <div className="form-error">{error}</div>}

            <button className="primary-button" disabled={loading}>
              {loading ? "Creating account..." : "Create account"}
              {!loading && <ArrowRight size={18} />}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>

          <p className="auth-legal">
            Your account details are securely protected.
          </p>
        </div>
      </section>
    </main>
  );
}
