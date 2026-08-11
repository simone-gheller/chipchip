import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "qrcode";
import { STARTING_STACK } from "@chipchip/engine";
import PrimaryButton from "../components/PrimaryButton";
import { generateLobbyCode } from "../lobbyCode";
import { setLobbyHandoff } from "../lobbyHandoff";
import "./CreateLobby.css";

export default function CreateLobby() {
  const navigate = useNavigate();
  const [lobbyCode] = useState(() => generateLobbyCode());
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [startingStack, setStartingStack] = useState(String(STARTING_STACK));

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(lobbyCode, {
      margin: 0,
      color: { dark: "#0b0e14", light: "#ffffff" },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [lobbyCode]);

  const canStart = name.trim().length > 0 && Number(startingStack) > 0;

  function handleStart() {
    if (!canStart) return;
    setLobbyHandoff(lobbyCode, {
      name: name.trim(),
      startingStack: Number(startingStack),
      isHost: true,
    });
    navigate(`/table/${lobbyCode}`);
  }

  return (
    <div className="screen">
      <div className="create-lobby__header">
        <h1>La tua lobby</h1>
        <p className="text-muted">
          Inquadra il QR o condividi il codice agli amici
        </p>
      </div>

      <div className="card field-group">
        <label className="field">
          Il tuo nome
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Es. Marco"
          />
        </label>
        <label className="field">
          Chip iniziali
          <input
            type="number"
            value={startingStack}
            onChange={(e) => setStartingStack(e.target.value)}
          />
        </label>
      </div>

      <div className="card create-lobby__qr-card">
        {qrDataUrl && <img src={qrDataUrl} alt={`QR lobby ${lobbyCode}`} />}
        <span className="create-lobby__code">{lobbyCode}</span>
      </div>

      <div className="create-lobby__spacer" />

      <PrimaryButton variant="primary" disabled={!canStart} onClick={handleStart}>
        Inizia partita
      </PrimaryButton>
    </div>
  );
}
