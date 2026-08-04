import { Route, Routes } from "react-router-dom";
import Home from "./screens/Home";
import CreateLobby from "./screens/CreateLobby";
import JoinLobby from "./screens/JoinLobby";
import Table from "./screens/Table";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/create" element={<CreateLobby />} />
      <Route path="/join" element={<JoinLobby />} />
      <Route path="/table/:lobbyCode" element={<Table />} />
    </Routes>
  );
}
