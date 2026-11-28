import type { ComponentType } from "react";
import type { StatusConfig } from "../../../../interfaces/vn/status-data";

export const StatusView: ComponentType<{ config: StatusConfig; variables: Record<string, unknown>; classic?: boolean; preview?: boolean; initialCategory?: string }>;
