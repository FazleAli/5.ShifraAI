import React, { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Login from './pages/Login'
import axios from 'axios'
import ProtectedRoute from './Components/ProtectedRoute'
import Navbar from './Components/Navbar'
import Builder from './pages/Builder'
import Billing from './pages/Billing'
import { Toaster } from "react-hot-toast"
export const ServerUrl = import.meta.env.VITE_SERVER_URL || "http://localhost:8000"
export const CLIENT_URL = import.meta.env.VITE_CLIENT_URL || "http://localhost:5173"
function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)


  useEffect(() => {

    const fetchMe = async () => {
      try {
        const res = await axios.get(ServerUrl + "/api/user/current-user", { withCredentials: true })
        setUser(res.data)
        setLoading(false)
      } catch (error) {
        console.log(error)
        setLoading(false)
      }
    }
    fetchMe()

  }, [])

  useEffect(() => {
    if (!user?._id) return

    const script = document.createElement('script')
    script.src = `${CLIENT_URL}/assistant.js`
    script.dataset.userId = user._id
    script.dataset.serverUrl = ServerUrl
    script.dataset.appWidget = "true"
    document.body.appendChild(script)

    return () => {
      script.remove()
      document.querySelectorAll('[data-shifra-app-widget="true"]').forEach((element) => element.remove())
    }
  }, [user?._id])


  return (
    <>

    <Toaster position='top-right'/>
      <Routes>

        <Route path='/login' element={<Login setUser={setUser}/>} />

        <Route path='/*' element={<ProtectedRoute user={user} loading={loading}>
          <Navbar setUser={setUser} user={user}/>
          <Routes>
            <Route path='/' element={<Home user={user}/>} />
            <Route path='/builder' element={<Builder user={user} setUser={setUser}/>}/>
            <Route path='/billing' element={<Billing user={user} setUser={setUser}/>}/>

            <Route path='*' element={<Navigate to="/" replace/>}/>
          </Routes>


        </ProtectedRoute>} />

      </Routes>

    </>
  )
}

export default App
