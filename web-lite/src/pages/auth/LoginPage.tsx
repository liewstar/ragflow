import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { Authorization, Token, UserInfo } from "@/constants/auth";
import { authStorage } from "@/lib/auth-storage";
import { rsaPsw } from "@/lib/rsa";
import { loginByPassword } from "@/services/auth-service";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await loginByPassword({
        email: email.trim(),
        password: rsaPsw(password),
      });
      if (response.data.code !== 0) {
        setError(response.data.message || "登录失败");
        return;
      }

      const authorization = response.headers["authorization"];
      const token = response.data.data.access_token ?? "";
      authStorage.setItems({
        [Authorization]: authorization ?? "",
        [Token]: token,
        [UserInfo]: JSON.stringify(response.data.data),
      });
      navigate("/");
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-5 bg-bg-app">
      <section className="relative z-10 w-full max-w-[500px] rounded-2xl border border-border-soft/70 bg-bg-panel shadow-panel p-7 md:p-8 animate-fade-in-up">
        <header className="flex items-start justify-between gap-3 mb-7">
          <div>
            <p className="text-xs uppercase tracking-[0.15em] text-text-muted">RAGFLOW LITE</p>
            <h1 className="text-2xl font-semibold tracking-tight text-text-primary mt-1 inline-flex items-center gap-2">
              <ShieldCheck className="size-6 text-bg-accent" />
              登录到工作台
            </h1>
            <p className="text-sm text-text-secondary mt-2">使用邮箱和密码登录，开始知识库问答。</p>
          </div>
        </header>

        <form className="space-y-4" onSubmit={onSubmit}>
          <div>
            <label className="text-sm text-text-secondary mb-1.5 block">邮箱</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
              <Input
                type="email"
                value={email}
                required
                placeholder="you@example.com"
                className="pl-9"
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="text-sm text-text-secondary mb-1.5 block">密码</label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
              <Input
                type="password"
                value={password}
                required
                placeholder="请输入密码"
                className="pl-9"
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-[#ff7575]/30 bg-[#ff5757]/10 text-state-error text-sm px-3 py-2">
              {error}
            </div>
          )}

          <Button type="submit" block loading={loading} className="h-10">
            <Sparkles className="size-4" />
            登录
          </Button>
        </form>
      </section>
    </main>
  );
}
