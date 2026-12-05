import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props { children: ReactNode; onReset?: () => void }
interface State { error: Error | null }

/** حاجز أخطاء: يمنع أن تتحول أي مشكلة في وحدة واحدة إلى شاشة بيضاء للموقع كله */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("GeoLab module error:", error, info.componentStack);
  }

  reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid h-full place-items-center overflow-y-auto p-4" role="alert">
        <div className="glass max-w-lg rounded-3xl p-6 text-center">
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-magma2/15" style={{ boxShadow: "inset 0 0 0 1px rgba(239,68,68,.4)" }}>
            <AlertTriangle className="size-6 text-magma2" />
          </div>
          <h2 className="mb-1 font-display text-lg font-black text-white">تعذّر عرض هذه الوحدة</h2>
          <p className="text-[13px] leading-relaxed text-slate-400">
            حدث خطأ غير متوقع أثناء تشغيل المحاكاة، وغالباً سببه تسريع الرسوميات في المتصفح. أعد المحاولة، وإن تكرر الخطأ جرّب متصفحاً آخر.
          </p>
          <button onClick={this.reset} className="btn btn-primary mt-4">
            <RotateCcw className="size-4" /> إعادة المحاولة
          </button>
          <p className="mt-3 break-words text-[10px] text-slate-600" dir="ltr">{this.state.error.message}</p>
        </div>
      </div>
    );
  }
}
