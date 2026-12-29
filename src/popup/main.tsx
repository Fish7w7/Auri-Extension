import { createRoot } from "react-dom/client";

import { localizeDocument } from "../i18n";
import { PopupApp } from "./PopupApp";
import { findPendingUpdate } from "./self-update";
import { UpdateNotice } from "./UpdateNotice";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("Elemento raiz do popup não encontrado.");

localizeDocument();
const update = await findPendingUpdate();
createRoot(root).render(update ? <UpdateNotice update={update} /> : <PopupApp />);
