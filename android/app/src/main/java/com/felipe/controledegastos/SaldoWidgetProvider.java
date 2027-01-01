package com.felipe.controledegastos;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Scanner;

/**
 * Widget da tela inicial com o saldo da conta e a fatura atual do cartão.
 *
 * Os números vêm da função RPC `widget_resumo` do Supabase (mesmos dados do app).
 * O último resultado fica guardado no aparelho para o widget continuar mostrando
 * algo quando estiver sem internet. Tocar no widget abre o aplicativo.
 */
public class SaldoWidgetProvider extends AppWidgetProvider {

    // Projeto Supabase compartilhado (Controle de Gastos + Meta Cartão).
    // A chave publicável é a mesma que já vai no app web: dá acesso somente às
    // tabelas e funções liberadas para o papel `anon`.
    private static final String SUPABASE_URL = "https://wehxklmujkjwhcaofesd.supabase.co";
    private static final String SUPABASE_ANON_KEY = "sb_publishable__QQ1JlP1c2iy6sZEIkIXpQ_ZcV2Wvl_";
    private static final String RPC_RESUMO = "/rest/v1/rpc/widget_resumo";

    private static final int TEMPO_LIMITE_MS = 4000;

    private static final String PREFS = "widget_resumo";
    private static final String CHAVE_SALDO = "saldo";
    private static final String CHAVE_FATURA = "fatura";
    private static final String CHAVE_MES = "fatura_mes";
    private static final String CHAVE_HORA = "hora";

    private static final String[] MESES = {
            "janeiro", "fevereiro", "março", "abril", "maio", "junho",
            "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        // Mostra na hora o que já está salvo e busca os valores atuais em seguida.
        for (int id : ids) {
            desenhar(context, manager, id);
        }
        buscarEAtualizar(context);
    }

    @Override
    public void onEnabled(Context context) {
        buscarEAtualizar(context);
    }

    // Busca o resumo no Supabase (em segundo plano) e redesenha os widgets.
    private void buscarEAtualizar(Context context) {
        final Context appContext = context.getApplicationContext();
        new Thread(() -> {
            try {
                JSONObject json = new JSONObject(chamarResumo());
                Double saldo = json.isNull("saldo") ? null : json.getDouble("saldo");
                double fatura = json.optDouble("fatura", 0);
                String mes = json.optString("fatura_mes", "");
                salvar(appContext, saldo, fatura, mes);
            } catch (Exception erro) {
                // Sem rede ou falha temporária: mantém o último valor salvo.
                return;
            }
            redesenharTodos(appContext);
        }).start();
    }

    private void redesenharTodos(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, SaldoWidgetProvider.class));
        for (int id : ids) {
            desenhar(context, manager, id);
        }
    }

    private void desenhar(Context context, AppWidgetManager manager, int id) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Double saldo = lerDouble(prefs, CHAVE_SALDO);
        double fatura = valorOuZero(prefs, CHAVE_FATURA);
        String mes = prefs.getString(CHAVE_MES, "");
        String hora = prefs.getString(CHAVE_HORA, "");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_saldo);

        views.setTextViewText(R.id.widget_fatura_rotulo, rotuloFatura(mes));
        views.setTextViewText(R.id.widget_fatura_valor, formatar(fatura));
        views.setTextViewText(R.id.widget_saldo_valor, saldo != null ? formatar(saldo) : "—");
        views.setTextColor(
                R.id.widget_saldo_valor,
                ContextCompat.getColor(
                        context,
                        saldo == null
                                ? R.color.widget_rotulo
                                : saldo < 0 ? R.color.widget_saldo_negativo : R.color.widget_saldo_positivo));
        views.setTextViewText(R.id.widget_atualizado, hora.isEmpty() ? "" : "atualizado às " + hora);

        views.setOnClickPendingIntent(R.id.widget_raiz, abrirApp(context));
        manager.updateAppWidget(id, views);
    }

    // Abre o app (a tela inicial dele já é o cartão com saldo e fatura).
    private static PendingIntent abrirApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setAction(Intent.ACTION_MAIN);
        intent.addCategory(Intent.CATEGORY_LAUNCHER);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
                context,
                0,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String chamarResumo() throws Exception {
        HttpURLConnection conexao = (HttpURLConnection) new URL(SUPABASE_URL + RPC_RESUMO).openConnection();
        try {
            conexao.setRequestMethod("POST");
            conexao.setRequestProperty("apikey", SUPABASE_ANON_KEY);
            conexao.setRequestProperty("Authorization", "Bearer " + SUPABASE_ANON_KEY);
            conexao.setRequestProperty("Content-Type", "application/json");
            conexao.setConnectTimeout(TEMPO_LIMITE_MS);
            conexao.setReadTimeout(TEMPO_LIMITE_MS);
            conexao.setDoOutput(true);

            try (OutputStream saida = conexao.getOutputStream()) {
                saida.write("{}".getBytes(StandardCharsets.UTF_8));
            }

            int codigo = conexao.getResponseCode();
            InputStream entrada = codigo >= 200 && codigo < 300
                    ? conexao.getInputStream()
                    : conexao.getErrorStream();
            if (entrada == null) {
                throw new IllegalStateException("Resposta vazia do servidor (" + codigo + ").");
            }

            try (Scanner leitor = new Scanner(entrada, "UTF-8").useDelimiter("\\A")) {
                String texto = leitor.hasNext() ? leitor.next() : "";
                if (codigo < 200 || codigo >= 300) {
                    throw new IllegalStateException("Servidor respondeu " + codigo + ": " + texto);
                }
                return texto;
            }
        } finally {
            conexao.disconnect();
        }
    }

    private static void salvar(Context context, Double saldo, double fatura, String mes) {
        SharedPreferences.Editor editor = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        if (saldo == null) {
            editor.remove(CHAVE_SALDO);
        } else {
            editor.putLong(CHAVE_SALDO, Double.doubleToRawLongBits(saldo));
        }
        editor.putLong(CHAVE_FATURA, Double.doubleToRawLongBits(fatura));
        editor.putString(CHAVE_MES, mes);
        editor.putString(CHAVE_HORA, new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date()));
        editor.apply();
    }

    private static Double lerDouble(SharedPreferences prefs, String chave) {
        if (!prefs.contains(chave)) return null;
        return Double.longBitsToDouble(prefs.getLong(chave, 0));
    }

    private static double valorOuZero(SharedPreferences prefs, String chave) {
        Double valor = lerDouble(prefs, chave);
        return valor != null ? valor : 0;
    }

    private static String rotuloFatura(String mes) {
        if (mes != null && mes.length() == 7) {
            try {
                int numero = Integer.parseInt(mes.substring(5, 7));
                if (numero >= 1 && numero <= 12) return "Fatura de " + MESES[numero - 1];
            } catch (NumberFormatException ignorado) {
                // Chave inesperada: cai no rótulo padrão.
            }
        }
        return "Fatura do cartão";
    }

    private static String formatar(double valor) {
        return NumberFormat.getCurrencyInstance(new Locale("pt", "BR")).format(valor);
    }
}
