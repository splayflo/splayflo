import { Circle, Group, Text } from "react-konva";
import type { TagNodeConfig } from "@/components/Compositor/utils/tagNodeConfig";

export function TagNode({ tag }: { tag: TagNodeConfig }) {
  return (
    <Group listening={false}>
      <Circle fill={tag.fill} radius={tag.radius} x={tag.x} y={tag.y} />
      <Text
        align="center"
        fill={tag.ink}
        fontFamily={tag.fontFamily}
        fontSize={tag.fontSize}
        height={tag.radius * 2}
        text={tag.text}
        verticalAlign="middle"
        width={tag.radius * 2}
        x={tag.x - tag.radius}
        y={tag.y - tag.radius}
      />
    </Group>
  );
}
