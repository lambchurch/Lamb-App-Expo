import { useDispatch, useSelector } from 'react-redux'

export const useAppDispatch = () => useDispatch<any>()
export const useAppSelector = useSelector
