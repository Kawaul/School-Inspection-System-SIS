import Link from "next/link";
import type { RankedRoom } from "@/lib/domain/scoring";

export function RankingList({ rooms }: { rooms: RankedRoom[] }) {
  return (
    <ol className="ranking">
      {rooms.map((room) => (
        <li className="ranking-row" key={room.room_code}>
          <Link className="ranking-btn" href={`/room/${room.room_code}`}>
            <span className="rank">{room.rank}</span>
            <span className="rank-room">{room.room_code}</span>
            <span className="rank-count">{room.points} ครั้ง</span>
            <span aria-hidden="true">›</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
