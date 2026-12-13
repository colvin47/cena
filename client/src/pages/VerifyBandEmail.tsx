import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";

export default function VerifyBandEmail() {
  const [location, setLocation] = useLocation();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const mutation = trpc.auth.confirmBandEmail.useMutation();
  useEffect(() => {
    const token = new URLSearchParams(location.split("?")[1] || "").get("token")?.trim();
    if (!token) { setStatus("error"); return; }
    mutation.mutate({ token }, { onSuccess: () => setStatus("success"), onError: () => setStatus("error") });
  // A rota é uma confirmação de uso único; não repetir a mutation em renders posteriores.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <main className="page legal-page"><span className="eyebrow brand-accent">conta de banda</span><h1>{status === "loading" ? "Confirmando seu e-mail…" : status === "success" ? "E-mail confirmado." : "Não foi possível confirmar."}</h1><p>{status === "loading" ? "Validando o token de uso único." : status === "success" ? "Sua conta de banda agora tem o endereço confirmado. Você já pode voltar ao CENA." : "O link pode ter expirado, já ter sido usado ou estar incompleto. Solicite um novo link pelo fluxo oficial quando o provedor transacional estiver configurado."}</p><button className="primary-button" type="button" onClick={() => setLocation("/")}>Voltar ao CENA</button></main>;
}
