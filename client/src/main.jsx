import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useParams } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles.css';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Catalog from './pages/Catalog.jsx';
import Book from './pages/Book.jsx';
import AuthForm from './components/AuthForm.jsx';
import RequireAuth from './components/RequireAuth.jsx';
import Account from './pages/Account.jsx';
import Librarian from './pages/Librarian.jsx';
import ManageCatalog from './pages/ManageCatalog.jsx';
import BookEditor from './pages/BookEditor.jsx';
import { Readers,ReaderDetail } from './pages/Readers.jsx';
import Reports from './pages/Reports.jsx';
import { AuthProvider } from './auth.jsx';

function BookRoute(){ const {id}=useParams();return <Book key={id}/>; }

createRoot(document.getElementById('root')).render(
  <BrowserRouter><AuthProvider>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="catalog" element={<Catalog />} />
        <Route path="catalog/:id" element={<BookRoute />} />
        <Route path="login" element={<AuthForm key="login" mode="login"/>} />
        <Route path="register" element={<AuthForm key="register" mode="register"/>} />
        <Route element={<RequireAuth role="reader"/>}><Route path="account" element={<Account/>}/></Route>
        <Route element={<RequireAuth role="librarian"/>}><Route path="librarian" element={<Librarian/>}/><Route path="librarian/catalog" element={<ManageCatalog/>}/><Route path="librarian/catalog/new" element={<BookEditor key="new"/>}/><Route path="librarian/catalog/:id/edit" element={<BookEditor key="edit"/>}/><Route path="librarian/readers" element={<Readers/>}/><Route path="librarian/readers/:id" element={<ReaderDetail/>}/><Route path="librarian/reports" element={<Reports/>}/></Route>
        <Route path="*" element={<section className="container page-space"><h1>Сторінку не знайдено</h1><a href="/">Повернутися на головну</a></section>} />
      </Route>
    </Routes>
  </AuthProvider></BrowserRouter>
);
