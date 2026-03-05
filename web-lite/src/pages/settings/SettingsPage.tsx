import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";

export function SettingsPage() {
  const navigate = useNavigate();
  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <section className="rounded-2xl bg-bg-panel border border-border-soft p-6 text-center">
        <h1 className="text-lg font-semibold text-text-primary">设置已迁移到聊天页弹窗</h1>
        <p className="text-sm text-text-secondary mt-2">请返回工作台，点击左下角“设置”。</p>
        <div className="mt-4">
          <Button onClick={() => navigate("/")}>返回工作台</Button>
        </div>
      </section>
    </main>
  );
}
