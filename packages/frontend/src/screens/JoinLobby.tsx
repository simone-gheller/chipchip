import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import QrScanner from "qr-scanner";
import { STARTING_STACK } from "@chipchip/engine";
import PrimaryButton from "../components/PrimaryButton";
import CodeInput from "../components/CodeInput";
import { setLobbyHandoff } from "../lobbyHandoff";
import "./JoinLobby.css";

export default function JoinLobby() {
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [startingStack, setStartingStack] = useState(String(STARTING_STACK));
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scannerRef = useRef<QrScanner | null>(null);

  useEffect(() => {
    if (!scanning || !videoRef.current) return;

    const scanner = new QrScanner(
      videoRef.current,
      (result) => {
        setCode(result.data.toUpperCase().slice(0, 6));
        setScanning(false);
      },
      { highlightScanRegion: true },
    );
    scannerRef.current = scanner;
    setScanError(null);

    scanner.start().catch(() => {
      setScanError("Impossibile accedere alla fotocamera. Inserisci il codice a mano.");
      setScanning(false);
    });

    return () => {
      scanner.stop();
      scanner.destroy();
      scannerRef.current = null;
    };
  }, [scanning]);

  const canEnter =
    code.trim().length >= 5 && name.trim().length > 0 && Number(startingStack) > 0;

  function handleEnter() {
    if (!canEnter) return;
    const lobbyCode = code.trim().toUpperCase();
    setLobbyHandoff(lobbyCode, {
      name: name.trim(),
      startingStack: Number(startingStack),
      isHost: false,
    });
    navigate(`/table/${lobbyCode}`);
  }

  return (
    <div className="screen">
      <div className="join-lobby__header">
        <h1>Entra in una lobby</h1>
        <p className="text-muted">Gratis, nessun account richiesto</p>
      </div>

      <div className="join-lobby__form">
        <div className="card field-group">
          <label className="field">
            Il tuo nome
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Es. Giulia"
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

        <div>
          <p className="text-muted" style={{ textAlign: "center", marginBottom: "var(--space-3)" }}>
            Codice lobby
          </p>
          <CodeInput value={code} onChange={setCode} />
        </div>

        <PrimaryButton variant="primary" disabled={!canEnter} onClick={handleEnter}>
          Entra
        </PrimaryButton>

        <div className="join-lobby__divider">oppure</div>

        {scanning ? (
          <div className="join-lobby__scan-area">
            <video ref={videoRef} muted playsInline />
          </div>
        ) : (
          <PrimaryButton variant="secondary" onClick={() => setScanning(true)}>
            Scansiona il QR dell'host
          </PrimaryButton>
        )}

        {scanError && <p className="join-lobby__scan-error">{scanError}</p>}
      </div>
    </div>
  );
}
