import { useSyncExternalStore } from 'react'
import { getThemeState, subscribeTheme } from '../utils/theme'

/** 当前外观偏好与实际生效的主题 */
export const useTheme = () => useSyncExternalStore(subscribeTheme, getThemeState)
