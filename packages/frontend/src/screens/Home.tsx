import { useNavigate } from "react-router-dom";
import PrimaryButton from "../components/PrimaryButton";
import "./Home.css";

export default function Home() {
  const navigate = useNavigate();

  return (
    <div className="screen home">
      <div className="home__brand">
        <img className="home__logo" src="/icon.svg" alt="" />
        <h1 className="home__title">
          Segna chip e puntate del poker tra amici.
        </h1>
        <p className="home__subtitle text-muted">
          Nessun denaro reale. Solo il tavolo, i chip fisici, gli amici.
        </p>
      </div>

      <div className="home__actions">
        <PrimaryButton variant="primary" onClick={() => navigate("/create")}>
          <span>
            Crea una lobby
            <span className="home__action-hint">Vale: pagamento una tantum</span>
          </span>
        </PrimaryButton>
        <PrimaryButton variant="secondary" onClick={() => navigate("/join")}>
          <span>
            Entra in una lobby
            <span className="home__action-hint text-muted">Gratis, nessun account</span>
          </span>
        </PrimaryButton>
      </div>
    </div>
  );
}
