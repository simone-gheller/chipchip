import { useNavigate } from "react-router-dom";
import PrimaryButton from "../components/PrimaryButton";
import "./Home.css";

const STEPS = [
  {
    title: "Crea una lobby",
    body: "Paga una volta sola, ottieni un codice e un QR da condividere.",
  },
  {
    title: "Condividi il codice",
    body: "Gli amici entrano gratis, senza account: QR o codice a 6 caratteri.",
  },
  {
    title: "Gioca dal vivo",
    body: "Stack, puntate e turni sincronizzati in tempo reale, nessun server per la partita.",
  },
];

const FEATURES = [
  {
    title: "Peer-to-peer",
    body: "Nessuno stato di gioco su un server: i telefoni al tavolo si parlano direttamente.",
  },
  {
    title: "Gratis per chi partecipa",
    body: "Solo chi crea la lobby paga, una tantum.",
  },
  {
    title: "Installabile",
    body: "Aggiungila alla home screen come un'app vera, nessuno store necessario.",
  },
  {
    title: "Pagamento singolo",
    body: "Mai un abbonamento, mai pubblicità.",
  },
];

export default function Home() {
  const navigate = useNavigate();

  return (
    <div className="landing">
      <section className="landing__hero">
        <img className="landing__logo" src="/icon.svg" alt="" />
        <h1 className="landing__title">
          Segna chip e puntate del poker tra amici.
        </h1>
        <p className="landing__subtitle text-muted">
          Nessun denaro reale. Solo il tavolo, i chip fisici, gli amici.
        </p>
        <div className="landing__actions">
          <PrimaryButton variant="primary" onClick={() => navigate("/create")}>
            <span>
              Crea una lobby
              <span className="landing__action-hint">Vale: pagamento una tantum</span>
            </span>
          </PrimaryButton>
          <PrimaryButton variant="secondary" onClick={() => navigate("/join")}>
            <span>
              Entra in una lobby
              <span className="landing__action-hint text-muted">Gratis, nessun account</span>
            </span>
          </PrimaryButton>
        </div>
      </section>

      <section className="landing__section">
        <h2 className="landing__section-title">Come funziona</h2>
        <ol className="landing__steps">
          {STEPS.map((step, i) => (
            <li key={step.title} className="landing__step">
              <span className="landing__step-number">{i + 1}</span>
              <div>
                <h3>{step.title}</h3>
                <p className="text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing__section">
        <h2 className="landing__section-title">Perché chipchip</h2>
        <div className="landing__features">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="card landing__feature">
              <h3>{feature.title}</h3>
              <p className="text-muted">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
