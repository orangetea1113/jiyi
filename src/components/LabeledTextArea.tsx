import { useRef } from 'react'
import { TextArea, type TextAreaProps, type TextAreaRef } from 'antd-mobile'
import { useNativeAttrs } from '../hooks/useNativeAttrs'

/** 带读屏名称的多行输入框（antd-mobile TextArea 不转发 aria-label） */
export default function LabeledTextArea({ label, ...props }: TextAreaProps & { label: string }) {
  const ref = useRef<TextAreaRef>(null)
  useNativeAttrs(ref, { 'aria-label': label })
  return <TextArea ref={ref} {...props} />
}
