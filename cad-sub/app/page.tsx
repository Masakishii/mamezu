import { redirect } from "next/navigation";

// 単体起動時の入口。豆図へ組み込むときは /cad ルートだけを持っていく。
export default function Home() {
  redirect("/cad");
}
