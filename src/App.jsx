import { useState, useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { loadData, saveData } from "./data/dataManager";
import Particles from "./components/Particles";
import HomePage from "./pages/HomePage";
import AdminPage from "./pages/AdminPage";

export default function App() {
  const [data, setData] = useState(null);

  useEffect(() => {
    loadData().then(setData);
  }, []);

  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(() => saveData(data), 300);
    return () => clearTimeout(timer);
  }, [data]);

  if (!data) {
    return <Particles count={25} />;
  }

  return (
    <>
      <Particles count={25} />
      <Routes>
        <Route path="/" element={<HomePage data={data} />} />
        <Route path="/admin" element={<AdminPage data={data} setData={setData} />} />
      </Routes>
    </>
  );
}
