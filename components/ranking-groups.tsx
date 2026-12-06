import Link from "next/link";
import type { RankGroup } from "@/lib/domain/scoring";

type RankingGroupsProps = {
  groups: RankGroup[];
  period: string;
  building: string;
  /** จำนวนรหัสห้องที่แสดงในแถวก่อนย่อเป็น "มีอีก N ห้อง" */
  previewLimit?: number;
};

export function RankingGroups({
  groups,
  period,
  building,
  previewLimit = 6,
}: RankingGroupsProps) {
  return (
    <ol className="ranking">
      {groups.map((group) => {
        const preview = group.rooms.slice(0, previewLimit);
        const extra = group.rooms.length - preview.length;

        return (
          <li className="ranking-row" key={group.rank}>
            <div className="ranking-group">
              <span className="rank">{group.rank}</span>

              <div className="rank-rooms">
                {preview.map((room) => (
                  <Link
                    key={room.room_code}
                    className="room-pill"
                    href={`/room/${room.room_code}`}
                    aria-label={`ห้อง ${room.room_code} อันดับ ${group.rank} ${group.points} ครั้ง`}
                  >
                    {room.room_code}
                  </Link>
                ))}

                {extra > 0 ? (
                  <Link
                    className="more-pill"
                    href={`/ranking/tied?period=${period}&building=${building}&points=${group.points}`}
                  >
                    มีอีก {extra} ห้อง
                  </Link>
                ) : null}
              </div>

              <span className="rank-count">{group.points} ครั้ง</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
