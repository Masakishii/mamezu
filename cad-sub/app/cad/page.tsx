import CadShell from "@/components/cad/CadShell";
import CadLoader from "@/components/cad/CadLoader";
import "@/components/cad/cad.css";

/**
 * CADサブ本体ルート。
 * 豆図（表入り版）へ組み込むときは、この app/cad/ と components/cad/ と
 * public/cad-assets/ をそのまま移し、CadLoader の basePath だけ合わせる。
 */
export default function CadPage() {
  return (
    <>
      <CadShell />
      <CadLoader />
    </>
  );
}
